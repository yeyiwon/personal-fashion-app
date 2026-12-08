import UIKit
import Capacitor

// Registers the in-app PoC plugin with the Capacitor bridge. Main.storyboard uses this class.
class BelloViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(BelloNativePlugin())
    }
}
