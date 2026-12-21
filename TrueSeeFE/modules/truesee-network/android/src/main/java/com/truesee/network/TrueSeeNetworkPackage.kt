package com.truesee.network

import android.app.Application
import android.content.Context
import com.facebook.react.modules.network.OkHttpClientProvider
import com.facebook.react.modules.network.ReactCookieJarContainer
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import java.net.Inet6Address
import java.net.InetAddress
import java.util.concurrent.TimeUnit
import okhttp3.Dns

/**
 * Some Wi-Fi networks hand out IPv6 addresses that lead nowhere. React Native tries those first and
 * waits without a limit, so pictures and requests hang. Try IPv4 first and stop waiting in time.
 */
class TrueSeeNetworkPackage : Package {
  override fun createApplicationLifecycleListeners(
    context: Context
  ): List<ApplicationLifecycleListener> = listOf(
    object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) {
        // One base client, so every copy shares its connections and its one disk cache.
        val base by lazy {
          OkHttpClientProvider.createClientBuilder(application)
            .connectTimeout(CONNECT_TIMEOUT_SECONDS, TimeUnit.SECONDS)
            .dns(Ipv4FirstDns)
            .build()
        }
        OkHttpClientProvider.setOkHttpClientFactory {
          base.newBuilder().cookieJar(ReactCookieJarContainer()).build()
        }
      }
    }
  )

  private object Ipv4FirstDns : Dns {
    override fun lookup(hostname: String): List<InetAddress> =
      Dns.SYSTEM.lookup(hostname).sortedBy { it is Inet6Address }
  }

  private companion object {
    const val CONNECT_TIMEOUT_SECONDS = 10L
  }
}
